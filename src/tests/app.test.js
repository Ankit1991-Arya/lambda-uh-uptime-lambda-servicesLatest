const rewire = require("rewire"),
    sinon = require('sinon'),
    sinonChai = require("sinon-chai"),
    chai = require('chai'),
    expect = chai.expect;
chai.use(sinonChai);

const uptimeJson = require("./uptime.json");

const app = rewire("../app/app.js");
const SUT_handler = app.handler;

describe("Lambda Unit Test", () => {
  let sandbox;
  let ddbSendStub, s3SendStub;

  beforeEach(() => {
    sandbox = sinon.createSandbox();

    // Mock DynamoDB ScanCommand
    ddbSendStub = sandbox.stub();
    app.__set__("ddbDocClient", { send: ddbSendStub });

    // Mock S3Client send
    s3SendStub = sandbox.stub();
    app.__set__("s3Client", { send: s3SendStub });

    // Mock streamToString
    // First call: return the detailed timestamps object
    const streamToStringStub = sandbox.stub();
    streamToStringStub.onFirstCall().resolves(JSON.stringify(uptimeJson));
    // Second call: return the summary JSON
    streamToStringStub.onSecondCall().resolves(JSON.stringify({
        '01': 99.00,
        '02': 99
    }));
    app.__set__("streamToString", streamToStringStub);
      
  });

  afterEach(() => {
    sandbox.restore();
  });

  it("should process active services and update SLA when S3 file exists", async () => {
    console.log("Running test: should process active services and update SLA when S3 file exists");
    // DynamoDB returns one active service
    ddbSendStub.resolves({
        Items: [{
            region: "us-west-2",
            service_id: "svc-123",
            monitoring_frequency: 5
        }]
    });

    // S3 HeadObject and GetObject succeed
    s3SendStub.onFirstCall().resolves({}); // HeadObject
    s3SendStub.onSecondCall().resolves({ Body: {} }); // GetObject

    await SUT_handler();
  });

  it("should handle S3 error other than NotFound", async () => {
      console.log("Running test: should handle S3 error other than NotFound");
      ddbSendStub.resolves({
          Items: [{
              region: "us-west-2",
              service_id: "svc-123",
              monitoring_frequency: 5
          }]
      });

      const s3Err = new Error("S3 error");
      s3Err.name = "SomeOtherError";
      s3SendStub.onFirstCall().rejects(s3Err);

      await SUT_handler();
  });

  it("should handle empty active services", async () => {
    console.log("Running test: should handle empty active services");
    ddbSendStub.resolves({ Items: [] });

    await SUT_handler();
  });

  it("should handle error thrown by HeadObject", async () => {
    console.log("Running test: should handle error thrown by HeadObject");
    // DynamoDB returns one active service
    ddbSendStub.resolves({
        Items: [{
            region: "us-west-2",
            service_id: "svc-123",
            monitoring_frequency: 5
        }]
    });

    // Simulate S3 HeadObject throwing NotFound error
    const notFoundError = new Error("File not found");
    notFoundError.name = "NotFound";
    s3SendStub.onFirstCall().rejects(notFoundError);
    await SUT_handler();    
  });

  it("should handle empty active services", async () => {
    console.log("Running test: should handle empty active services");
    ddbSendStub.resolves({ Items: [] });
    await SUT_handler();
    expect(ddbSendStub).to.have.been.called;
    // S3 should not be called
    expect(s3SendStub).to.not.have.been.called;
  });

  it("should handle DynamoDB scan error gracefully", async () => {
    console.log("Running test: should handle DynamoDB scan error gracefully");
    ddbSendStub.rejects(new Error("DDB error"));
    await SUT_handler();
    expect(ddbSendStub).to.have.been.called;
    // S3 should not be called
    expect(s3SendStub).to.not.have.been.called;
  });

  it("should handle S3 error other than NotFound", async () => {
    console.log("Running test: should handle S3 error other than NotFound");
    ddbSendStub.resolves({
        Items: [{
            region: "us-west-2",
            service_id: "svc-123",
            monitoring_frequency: 5
        }]
    });

    const s3Err = new Error("S3 error");
    s3Err.name = "SomeOtherError";
    s3SendStub.onFirstCall().rejects(s3Err);
    await SUT_handler();
  });

  it("should test handle error", async () => {
    console.log("Running test: should test handle error");
    // S3 HeadObject throws NotFound
    const notFoundErr = new Error("Not found");
    notFoundErr.name = "NotFound";
    ddbSendStub.rejects(notFoundErr);
    await SUT_handler();
  });

});